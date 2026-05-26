"use client"

import { useCallback, useRef } from "react"
import Editor, { OnMount } from "@monaco-editor/react"

interface CodeEditorProps {
  value: string
  onChange: (value: string) => void
  language?: string
  dark?: boolean
}

const DEFAULT_CODES: Record<string, string> = {
  python: `# Sample code
print("Hello, World!")`,
  javascript: `// Sample code
console.log("Hello, World!");`,
  typescript: `// Sample code
console.log("Hello from TypeScript");`,
  cpp: `// Sample code
#include <iostream>
using namespace std;
int main() {
    cout << "Hello, World!" << endl;
    return 0;
}`,
  c: `// Sample code
#include <stdio.h>
int main() {
    printf("Hello, World!\\n");
    return 0;
}`,
  rust: `// Sample code
fn main() {
    println!("Hello, World!");
}`,
  java: `// Sample code
public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, World!");
    }
}`,
  go: `// Sample code
package main
import "fmt"
func main() {
    fmt.Println("Hello, World!")
}`,
  ruby: `# Sample code
puts "Hello, World!"`,
  php: `<?php // Sample code
echo "Hello, World!\\n";`,
  json: `{
    "name": "John",
    "age": 30,
    "city": "New York",
    "hobbies": ["reading", "coding", "music"]
}`,
  sql: `-- Sample code
select users.name, orders.total
from users
inner join orders on users.id = orders.user_id
where orders.total > 100
order by orders.total desc;`,
}

export default function CodeEditor({ value, onChange, language = "python", dark = true }: CodeEditorProps) {
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null)

  const handleMount: OnMount = (editor) => {
    editorRef.current = editor
    editor.focus()
  }

  const handleChange = useCallback(
    (val: string | undefined) => {
      if (val !== undefined) onChange(val)
    },
    [onChange]
  )

  return (
    <div className="h-full w-full">
      <Editor
        language={language}
        theme={dark ? "vs-dark" : "vs"}
        value={value ?? ""}
        onChange={handleChange}
        onMount={handleMount}
        options={{
          minimap: { enabled: false },
          fontSize: 14,
          lineNumbers: "on",
          scrollBeyondLastLine: false,
          automaticLayout: true,
          tabSize: 4,
          wordWrap: "on",
          padding: { top: 12 },
          smoothScrolling: true,
          cursorBlinking: "smooth",
          cursorSmoothCaretAnimation: "on",
          bracketPairColorization: { enabled: true },
          renderWhitespace: "selection",
          fontFamily: "'Fira Code', 'Cascadia Code', 'JetBrains Mono', monospace",
          fontLigatures: true,
        }}
      />
    </div>
  )
}

export { DEFAULT_CODES }
