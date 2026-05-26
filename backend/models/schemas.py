from pydantic import BaseModel


class CodeRequest(BaseModel):
    code: str
    language: str = "python"
    stdin: str = ""


class CodeResponse(BaseModel):
    output: str
    error: str
    status: str
    execution_time: float | None = None


class StdinRequest(BaseModel):
    data: str
