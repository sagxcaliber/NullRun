import asyncio
import shutil
import time


class ProcessSession:
    def __init__(self, proc, temp_dir, timeout, lang_config):
        self.id = f"{int(time.monotonic() * 1000000):x}"[:8]
        self.proc = proc
        self.temp_dir = temp_dir
        self.lang_config = lang_config
        self.idle_timeout = max(30, timeout)
        self.max_duration = timeout + 30
        self.created_at = time.monotonic()
        self.last_activity = self.created_at
        self._stdin_open = True

    @property
    def is_expired(self):
        return time.monotonic() - self.created_at > self.max_duration

    @property
    def is_idle(self):
        return time.monotonic() - self.last_activity > self.idle_timeout

    @property
    def is_running(self):
        return self.proc.returncode is None

    def mark_activity(self):
        self.last_activity = time.monotonic()

    async def write_stdin(self, data: str | bytes):
        if self.proc.stdin and not self.proc.stdin.is_closing() and self._stdin_open:
            encoded = data.encode() if isinstance(data, str) else data
            self.proc.stdin.write(encoded)
            await self.proc.stdin.drain()
        self.mark_activity()

    async def close_stdin(self):
        if self.proc.stdin and not self.proc.stdin.is_closing() and self._stdin_open:
            self.proc.stdin.close()
            self._stdin_open = False


class SessionManager:
    def __init__(self):
        self._sessions: dict[str, ProcessSession] = {}

    def create(self, proc, temp_dir, timeout, lang_config) -> ProcessSession:
        session = ProcessSession(proc, temp_dir, timeout, lang_config)
        self._sessions[session.id] = session
        return session

    def get(self, session_id: str) -> ProcessSession | None:
        return self._sessions.get(session_id)

    async def remove(self, session_id: str):
        session = self._sessions.pop(session_id, None)
        if not session:
            return
        await session.close_stdin()
        if session.is_running:
            session.proc.kill()
        try:
            await session.proc.wait()
        except Exception:
            pass
        shutil.rmtree(session.temp_dir, ignore_errors=True)

    async def cleanup_expired(self):
        while True:
            await asyncio.sleep(5)
            expired = [
                sid for sid, s in list(self._sessions.items()) if s.is_expired
            ]
            for sid in expired:
                await self.remove(sid)
