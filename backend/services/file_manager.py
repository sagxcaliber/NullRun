import os
import tempfile


class FileManager:
    def __init__(self):
        self.base_dir = tempfile.mkdtemp(prefix="pycompile_")

    def create_temp_file(self, code: str, filename: str) -> str:
        os.makedirs(self.base_dir, exist_ok=True)
        file_path = os.path.join(self.base_dir, filename)
        with open(file_path, "w") as f:
            f.write(code)
        return self.base_dir

    def cleanup(self):
        import shutil
        shutil.rmtree(self.base_dir, ignore_errors=True)
