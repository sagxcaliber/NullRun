import os
import platform
import shutil

# Which executor backend to use: "nsjail" or "docker"
# - nsjail: lightweight Linux-native sandbox (recommended on Linux)
# - docker: container-based sandbox (fallback on macOS or when nsjail absent)
EXECUTOR_BACKEND = os.getenv("NULLRUN_EXECUTOR", "nsjail")


# Detect what's actually available
def resolve_executor() -> str:
    chosen = EXECUTOR_BACKEND
    if chosen == "nsjail":
        if platform.system() == "Darwin":
            print("[settings] nsjail not available on macOS, falling back to docker")
            return "docker"
        if not shutil.which("nsjail"):
            print("[settings] nsjail not found, falling back to docker")
            return "docker"
        return "nsjail"
    # docker fallback
    if not shutil.which("docker"):
        raise RuntimeError("Docker is not installed and no alternative executor available")
    return "docker"
