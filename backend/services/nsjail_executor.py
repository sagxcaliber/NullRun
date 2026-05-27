import asyncio
import os
import tempfile

from config.languages import LANGUAGES
from services.file_manager import FileManager


class NsJailExecutor:
    def __init__(self):
        self.timeout = 5
        self.memory = "128m"
        self.cpus = "0.5"

    async def execute(self, code: str, language: str = "python", stdin: str = "") -> dict:
        lang_config = LANGUAGES.get(language)
        if not lang_config:
            return {"output": "", "error": f"Unsupported language: {language}", "status": "error"}

        if stdin and not stdin.endswith("\n"):
            stdin += "\n"

        file_manager = FileManager()
        temp_dir = file_manager.create_temp_file(code, lang_config["filename"])
        print(f"[DEBUG] execute: lang={language}, temp_dir={temp_dir}, file={lang_config['filename']}")

        timeout = lang_config.get("timeout", self.timeout)
        memory = lang_config.get("memory", self.memory)

        try:
            result = await self._run_sandbox(temp_dir, lang_config, stdin, timeout, memory)
            print(f"[DEBUG] execute result: {result}")
            return result
        except asyncio.TimeoutError:
            print(f"[DEBUG] execute timeout after {timeout}s")
            return {"output": "", "error": f"Execution timed out after {timeout} seconds", "status": "timeout"}
        except Exception as e:
            print(f"[DEBUG] execute exception: {e}")
            return {"output": "", "error": str(e), "status": "error"}
        finally:
            file_manager.cleanup()

    def _build_nsjail_cmd(self, temp_dir: str, shell_cmd: str, timeout: int, memory: str, nsjail_timeout: int | None = None) -> list:
        cmd = [
            "sudo", "nsjail",
            "--chroot", "/",
            "--bindmount", f"{temp_dir}:/app:rw",
            "--bindmount_ro", "/usr:/usr",
            "--bindmount_ro", "/lib:/lib",
            "--bindmount_ro", "/lib64:/lib64",
            "--bindmount_ro", "/etc:/etc",
            "--bindmount_ro", "/proc:/proc",
            "-m", "none:/tmp:tmpfs:size=268435456",
            "--env", "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
            "--env", "GOCACHE=/tmp/gocache",
            "--env", "HOME=/tmp",
            "--time_limit", str(nsjail_timeout if nsjail_timeout is not None else max(timeout, 60)),
            "--rlimit_nofile", "65536",
            "--rlimit_fsize", "256",
            "--rlimit_as", "max",
            "--disable_clone_newuser",
            "--disable_clone_newcgroup",
            "--disable_clone_newns",
            "--disable_clone_newpid",
            "--disable_clone_newipc",
            "--disable_clone_newuts",
            "--disable_clone_newnet",
            "--proc_path", "/proc",
            "--really_quiet",
            "--",
            "/bin/sh", "-c", shell_cmd,
        ]
        print(f"[DEBUG] nsjail cmd: {' '.join(cmd[:8])} ... /bin/sh -c {shell_cmd}")
        return cmd

    async def execute_stream(self, code: str, language: str = "python", stdin: str = ""):
        lang_config = LANGUAGES.get(language)
        if not lang_config:
            yield {"type": "done", "status": "error", "error": f"Unsupported language: {language}"}
            return

        if stdin and not stdin.endswith("\n"):
            stdin += "\n"

        file_manager = FileManager()
        temp_dir = file_manager.create_temp_file(code, lang_config["filename"])
        timeout = lang_config.get("timeout", self.timeout)
        memory = lang_config.get("memory", self.memory)

        if lang_config["compile_cmd"]:
            shell_cmd = f"{lang_config['compile_cmd']} && {lang_config['run_cmd']}"
        else:
            shell_cmd = lang_config["run_cmd"]

        nsjail_cmd = self._build_nsjail_cmd(temp_dir, shell_cmd, timeout, memory)
        proc = None
        stderr_task = None

        try:
            proc = await asyncio.create_subprocess_exec(
                *nsjail_cmd,
                stdin=asyncio.subprocess.PIPE,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )

            if stdin:
                proc.stdin.write(stdin.encode())
            await proc.stdin.drain()
            proc.stdin.close()

            stderr_lines = []

            async def collect_stderr():
                async for line in proc.stderr:
                    stderr_lines.append(line.decode())

            stderr_task = asyncio.create_task(collect_stderr())

            deadline = asyncio.get_event_loop().time() + timeout + 2
            while True:
                remaining = deadline - asyncio.get_event_loop().time()
                if remaining <= 0:
                    raise asyncio.TimeoutError()

                try:
                    line = await asyncio.wait_for(proc.stdout.readline(), timeout=min(remaining, 1.0))
                except asyncio.TimeoutError:
                    continue

                if not line:
                    break
                yield {"type": "stdout", "text": line.decode()}

            if stderr_task:
                await stderr_task

            stderr = "".join(stderr_lines).strip()
            if stderr:
                yield {"type": "done", "status": "error", "error": stderr}
            else:
                yield {"type": "done", "status": "success"}

        except asyncio.TimeoutError:
            if stderr_task:
                stderr_task.cancel()
            yield {"type": "done", "status": "timeout", "error": f"Timed out after {timeout}s"}
        except Exception as e:
            yield {"type": "done", "status": "error", "error": str(e)}
        finally:
            if proc and proc.returncode is None:
                proc.kill()
            file_manager.cleanup()

    async def start_session(self, code: str, language: str = "python"):
        lang_config = LANGUAGES.get(language)
        if not lang_config:
            raise ValueError(f"Unsupported language: {language}")

        base_dir = tempfile.mkdtemp(prefix="pycompile_")
        file_path = os.path.join(base_dir, lang_config["filename"])
        with open(file_path, "w") as f:
            f.write(code)

        timeout = lang_config.get("timeout", self.timeout)
        memory = lang_config.get("memory", self.memory)

        if lang_config["compile_cmd"]:
            shell_cmd = f"{lang_config['compile_cmd']} && {lang_config['run_cmd']}"
        else:
            shell_cmd = lang_config["run_cmd"]

        nsjail_cmd = self._build_nsjail_cmd(base_dir, shell_cmd, timeout, memory, nsjail_timeout=300)

        proc = await asyncio.create_subprocess_exec(
            *nsjail_cmd,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )

        return proc, base_dir, lang_config

    async def _run_sandbox(self, temp_dir: str, config: dict, stdin: str, timeout: int = 5, memory: str = "128m") -> dict:
        if config["compile_cmd"]:
            shell_cmd = f"{config['compile_cmd']} && {config['run_cmd']}"
        else:
            shell_cmd = config["run_cmd"]

        nsjail_cmd = self._build_nsjail_cmd(temp_dir, shell_cmd, timeout, memory)

        proc = await asyncio.create_subprocess_exec(
            *nsjail_cmd,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )

        try:
            stdout, stderr = await asyncio.wait_for(
                proc.communicate(input=stdin.encode() if stdin else None),
                timeout=timeout + 2,
            )
        except asyncio.TimeoutError:
            print(f"[DEBUG] _run_sandbox timeout after {timeout+2}s")
            proc.kill()
            raise

        stdout_str = stdout.decode().strip() if stdout else ""
        stderr_str = stderr.decode().strip() if stderr else ""
        rc = proc.returncode
        print(f"[DEBUG] _run_sandbox rc={rc} stdout_len={len(stdout_str)} stderr_len={len(stderr_str)}")
        if stdout_str:
            print(f"[DEBUG] stdout: {stdout_str[:200]}")
        if stderr_str:
            print(f"[DEBUG] stderr: {stderr_str[:200]}")

        if stderr_str:
            if stdout_str:
                stdout_str += "\n"
            return {"output": stdout_str, "error": stderr_str, "status": "error"}

        return {"output": stdout_str, "error": "", "status": "success"}
