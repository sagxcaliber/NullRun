import asyncio
import json
import os
import subprocess
import tempfile
import time

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from models.schemas import CodeRequest, CodeResponse, StdinRequest
from services.nsjail_executor import NsJailExecutor
from services.session_manager import SessionManager

app = FastAPI(title="NullRun Compiler API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

executor = NsJailExecutor()
session_manager = SessionManager()
_cleanup_task: asyncio.Task | None = None


@app.on_event("startup")
async def startup():
    global _cleanup_task
    _cleanup_task = asyncio.create_task(session_manager.cleanup_expired())


@app.on_event("shutdown")
async def shutdown():
    if _cleanup_task:
        _cleanup_task.cancel()
        try:
            await _cleanup_task
        except asyncio.CancelledError:
            pass


@app.post("/run", response_model=CodeResponse)
async def run_code(req: CodeRequest):
    return await executor.execute(req.code, req.language, req.stdin)


@app.post("/run/stream")
async def run_code_stream(req: CodeRequest):
    async def event_stream():
        async for chunk in executor.execute_stream(req.code, req.language, req.stdin):
            yield f"data: {json.dumps(chunk)}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/run/start")
async def start_session(req: CodeRequest):
    try:
        proc, temp_dir, lang_config = await executor.start_session(req.code, req.language)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    session = session_manager.create(
        proc, temp_dir,
        lang_config.get("timeout", executor.timeout),
        lang_config,
    )
    return {"session_id": session.id}


@app.get("/run/{session_id}/stream")
async def stream_session(session_id: str):
    session = session_manager.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    async def event_stream():
        proc = session.proc

        stderr_lines = []

        async def collect_stderr():
            async for line in proc.stderr:
                stderr_lines.append(line.decode())

        stderr_task = asyncio.create_task(collect_stderr())

        try:
            while True:
                if session.is_idle and session.is_running:
                    yield f"data: {json.dumps({'type': 'done', 'status': 'timeout', 'error': 'No output or input for too long'})}\n\n"
                    return

                try:
                    data = await asyncio.wait_for(
                        proc.stdout.read(1024),
                        timeout=1.0,
                    )
                except asyncio.TimeoutError:
                    continue

                if not data:
                    break

                session.mark_activity()
                yield f"data: {json.dumps({'type': 'stdout', 'text': data.decode()})}\n\n"
        except GeneratorExit:
            pass
        finally:
            stderr_task.cancel()
            try:
                await stderr_task
            except BaseException:
                pass
            await session_manager.remove(session_id)

        stderr = "".join(stderr_lines).strip()
        if stderr:
            yield f"data: {json.dumps({'type': 'done', 'status': 'error', 'error': stderr})}\n\n"
        else:
            yield f"data: {json.dumps({'type': 'done', 'status': 'success'})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/run/{session_id}/stdin")
async def send_stdin(session_id: str, req: StdinRequest):
    session = session_manager.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    await session.write_stdin(req.data)
    return {"ok": True}


@app.post("/run/{session_id}/stop")
async def stop_session(session_id: str):
    session = session_manager.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    await session_manager.remove(session_id)
    return {"ok": True}


@app.post("/format")
async def format_code(req: CodeRequest):
    try:
        formatted = await _format(req.code, req.language)
        return {"formatted_code": formatted}
    except ValueError as e:
        return {"formatted_code": req.code, "error": str(e)}
    except Exception as e:
        return {"formatted_code": req.code, "error": f"Format error: {str(e)}"}


async def _format(code: str, language: str) -> str:
    formatters = {
        "python": _format_python,
        "javascript": _format_javascript,
        "typescript": _format_typescript,
        "go": _format_go,
        "json": _format_json,
        "sql": _format_sql,
    }

    fmt = formatters.get(language)
    if not fmt:
        raise ValueError(f"Formatting not supported for {language}")

    return await fmt(code)


async def _format_python(code: str) -> str:
    with tempfile.NamedTemporaryFile(mode="w", suffix=".py", delete=False) as f:
        f.write(code)
        fname = f.name
    try:
        proc = await asyncio.create_subprocess_exec(
            "python3", "-m", "black", "--quiet", fname,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        )
        _, stderr = await asyncio.wait_for(proc.communicate(), timeout=10)
        if proc.returncode != 0:
            raise ValueError(stderr.decode().strip() or "black failed")
        with open(fname) as f:
            return f.read()
    finally:
        os.unlink(fname)


async def _format_javascript(code: str) -> str:
    return await _format_prettier(code, "babel")


async def _format_typescript(code: str) -> str:
    return await _format_prettier(code, "typescript")


async def _format_prettier(code: str, parser: str) -> str:
    proc = await asyncio.create_subprocess_exec(
        "prettier", "--parser", parser, "--stdin-filepath", f"file.{parser}",
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    stdout, stderr = await asyncio.wait_for(
        proc.communicate(input=code.encode()), timeout=15,
    )
    if proc.returncode != 0:
        raise ValueError(stderr.decode().strip() or "prettier failed")
    return stdout.decode()


async def _format_go(code: str) -> str:
    proc = await asyncio.create_subprocess_exec(
        "gofmt",
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    stdout, stderr = await asyncio.wait_for(
        proc.communicate(input=code.encode()), timeout=10,
    )
    if proc.returncode != 0:
        raise ValueError(stderr.decode().strip() or "gofmt failed")
    return stdout.decode()


async def _format_json(code: str) -> str:
    proc = await asyncio.create_subprocess_exec(
        "python3", "-m", "json.tool",
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    stdout, stderr = await asyncio.wait_for(
        proc.communicate(input=code.encode()), timeout=10,
    )
    if proc.returncode != 0:
        raise ValueError(stderr.decode().strip() or "Invalid JSON")
    return stdout.decode()


async def _format_sql(code: str) -> str:
    proc = await asyncio.create_subprocess_exec(
        "python3", "-c",
        "import sqlparse,sys; print(sqlparse.format(sys.stdin.read(), keyword_case='upper', reindent=True))",
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    stdout, stderr = await asyncio.wait_for(
        proc.communicate(input=code.encode()), timeout=10,
    )
    if proc.returncode != 0:
        raise ValueError(stderr.decode().strip() or "SQL format failed")
    return stdout.decode()


@app.get("/health")
async def health():
    return {"status": "ok", "backend": "nsjail"}
