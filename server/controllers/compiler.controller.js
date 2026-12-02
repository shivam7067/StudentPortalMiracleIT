const ONLINECOMPILER_API_URL = 'https://api.onlinecompiler.io/api/run-code-sync/';

// Supported compiler IDs verified directly against OnlineCompiler.io documentation & live schema
const SUPPORTED_COMPILERS = {
  'python-3.14': {
    id: 'python-3.14',
    name: 'Python 3.14',
    language: 'python',
    extension: 'py',
    defaultTemplate: `# Python 3.14 Solution
import sys

def main():
    # Read input from stdin if provided
    lines = sys.stdin.read().split()
    if lines:
        print(f"Received input: {lines}")
    else:
        print("Hello from OnlineCompiler.io Python sandbox!")

if __name__ == '__main__':
    main()
`,
  },
  'gcc-15': {
    id: 'gcc-15',
    name: 'C (gcc 15)',
    language: 'c',
    extension: 'c',
    defaultTemplate: `// C (gcc 15) Solution
#include <stdio.h>

int main() {
    char input[256];
    if (fgets(input, sizeof(input), stdin)) {
        printf("Received input: %s\\n", input);
    } else {
        printf("Hello from OnlineCompiler.io C sandbox!\\n");
    }
    return 0;
}
`,
  },
  'g++-15': {
    id: 'g++-15',
    name: 'C++ (g++ 15)',
    language: 'cpp',
    extension: 'cpp',
    defaultTemplate: `// C++ (g++ 15) Solution
#include <iostream>
#include <string>

using namespace std;

int main() {
    string input;
    if (getline(cin, input) && !input.empty()) {
        cout << "Received input: " << input << endl;
    } else {
        cout << "Hello from OnlineCompiler.io C++ sandbox!" << endl;
    }
    return 0;
}
`,
  },
  'openjdk-25': {
    id: 'openjdk-25',
    name: 'Java 25',
    language: 'java',
    extension: 'java',
    defaultTemplate: `// Java 25 Solution
import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in);
        if (scanner.hasNextLine()) {
            String line = scanner.nextLine();
            System.out.println("Received input: " + line);
        } else {
            System.out.println("Hello from OnlineCompiler.io Java sandbox!");
        }
        scanner.close();
    }
}
`,
  },
  'nodejs-24': {
    id: 'nodejs-24',
    name: 'JavaScript (Node.js 24)',
    language: 'javascript',
    extension: 'js',
    defaultTemplate: `// JavaScript (Node.js 24) Solution
const fs = require('fs');

function main() {
    const input = fs.readFileSync(0, 'utf-8').trim();
    if (input) {
        console.log(\`Received input: \${input}\`);
    } else {
        console.log('Hello from OnlineCompiler.io JavaScript sandbox!');
    }
}

main();
`,
  },
};

/**
 * Get list of supported languages and compilers
 */
const getSupportedLanguages = async (req, res) => {
  return res.status(200).json({
    success: true,
    data: Object.values(SUPPORTED_COMPILERS).map((item) => ({
      id: item.id,
      name: item.name,
      language: item.language,
      defaultTemplate: item.defaultTemplate,
    })),
  });
};

/**
 * Execute code synchronously via OnlineCompiler.io API
 */
const runCode = async (req, res) => {
  try {
    const { compiler, code, input } = req.body;

    // Validate compiler ID
    if (!compiler || typeof compiler !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Compiler ID is required and must be a valid string.',
      });
    }

    if (!SUPPORTED_COMPILERS[compiler]) {
      return res.status(400).json({
        success: false,
        message: `Unsupported compiler '${compiler}'. Supported compilers are: ${Object.keys(SUPPORTED_COMPILERS).join(', ')}`,
      });
    }

    // Validate code content
    if (!code || typeof code !== 'string' || code.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Source code cannot be empty.',
      });
    }

    // Check code size (OnlineCompiler limit is 100 KB)
    const codeBytes = Buffer.byteLength(code, 'utf8');
    if (codeBytes > 100 * 1024) {
      return res.status(400).json({
        success: false,
        message: 'Source code exceeds maximum limit of 100 KB.',
      });
    }

    // Validate stdin input (optional, max 100 KB)
    const stdinInput = typeof input === 'string' ? input : '';
    const inputBytes = Buffer.byteLength(stdinInput, 'utf8');
    if (inputBytes > 100 * 1024) {
      return res.status(400).json({
        success: false,
        message: 'Custom input (stdin) exceeds maximum limit of 100 KB.',
      });
    }

    // Check OnlineCompiler API Key
    const apiKey = process.env.ONLINECOMPILER_API_KEY?.trim();
    if (!apiKey) {
      return res.status(503).json({
        success: false,
        message:
          'ONLINECOMPILER_API_KEY is not configured on the server. Please add your OnlineCompiler.io API key to server/.env.',
      });
    }

    // Call OnlineCompiler.io synchronous endpoint
    // Timeout set to 25 seconds (OnlineCompiler max per-run timeout is 30s)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);

    try {
      const response = await fetch(ONLINECOMPILER_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: apiKey, // OnlineCompiler uses bare API key in Authorization header without Bearer prefix
        },
        body: JSON.stringify({
          compiler,
          code,
          input: stdinInput,
          time_limit: 10,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        if (response.status === 429) {
          return res.status(429).json({
            success: false,
            message:
              data?.error ||
              'OnlineCompiler execution quota reached or sandbox is currently busy. Please wait a moment and try again.',
          });
        }

        if (response.status === 403 || response.status === 404) {
          return res.status(502).json({
            success: false,
            message:
              'Invalid or unauthorized OnlineCompiler.io API key. Please check your backend ONLINECOMPILER_API_KEY.',
          });
        }

        return res.status(response.status >= 500 ? 502 : response.status).json({
          success: false,
          message: data?.error || `Code compilation failed with HTTP status ${response.status}.`,
        });
      }

      // OnlineCompiler returns HTTP 200 even when code has compilation/runtime errors
      return res.status(200).json({
        success: true,
        data: {
          output: data.output || '',
          error: data.error || '',
          status: data.status || (data.exit_code === 0 ? 'success' : 'error'),
          exit_code: typeof data.exit_code === 'number' ? data.exit_code : (data.status === 'success' ? 0 : 1),
          signal: data.signal ?? null,
          truncated: Boolean(data.truncated),
          time: data.time || '0.00',
          total: data.total || '0.00',
          memory: data.memory || '0',
          compiler,
        },
      });
    } catch (fetchError) {
      clearTimeout(timeoutId);

      if (fetchError.name === 'AbortError') {
        return res.status(504).json({
          success: false,
          message: 'Code execution timed out after 25 seconds. Please optimize your program loop or logic.',
        });
      }

      console.error('OnlineCompiler.io request network failure:', fetchError);
      return res.status(502).json({
        success: false,
        message: 'Failed to communicate with OnlineCompiler.io service. Please check network connectivity.',
      });
    }
  } catch (err) {
    console.error('Unhandled compiler controller error:', err);
    return res.status(500).json({
      success: false,
      message: 'An internal server error occurred while executing the code.',
    });
  }
};

module.exports = {
  runCode,
  getSupportedLanguages,
  SUPPORTED_COMPILERS,
};
