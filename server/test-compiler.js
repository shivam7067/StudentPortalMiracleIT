const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

// Ensure JWT_SECRET is available for isolated test runs without .env
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = 'test_only_jwt_secret';
}

const app = require('./app');
const { SUPPORTED_COMPILERS } = require('./controllers/compiler.controller');

async function runCompilerTests() {
  console.log('\n==================== COMPILER ENDPOINT TEST SUITE ====================\n');

  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}/api/compiler`;

  let passed = 0;
  let failed = 0;

  function assert(condition, testName, detail = '') {
    if (condition) {
      console.log(`  ✓ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${testName} ${detail ? `(${detail})` : ''}`);
      failed++;
    }
  }

  // Generate tokens for testing
  const jwtSecret = process.env.JWT_SECRET;
  const studentToken = jwt.sign(
    { id: '65f123456789abcdef123456', role: 'student', email: 'teststudent@miracleit.com' },
    jwtSecret,
    { expiresIn: '1h' }
  );
  const teacherToken = jwt.sign(
    { id: '65f987654321fedcba654321', role: 'teacher', email: 'testteacher@miracleit.com' },
    jwtSecret,
    { expiresIn: '1h' }
  );

  try {
    // 1. Language Reference Endpoint
    const langRes = await fetch(`${baseUrl}/languages`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    const langData = await langRes.json();
    assert(langRes.status === 200 && langData.success === true, 'GET /languages returns 200 with supported compilers');
    const ids = langData.data.map((l) => l.id);
    assert(
      ids.includes('python-3.14') &&
      ids.includes('gcc-15') &&
      ids.includes('g++-15') &&
      ids.includes('openjdk-25') &&
      ids.includes('nodejs-24'),
      'Languages include verified compiler IDs: python-3.14, gcc-15, g++-15, openjdk-25, nodejs-24'
    );

    // 2. Authentication: Unauthenticated request must return 401
    const unauthRes = await fetch(`${baseUrl}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ compiler: 'python-3.14', code: 'print("hello")' }),
    });
    assert(unauthRes.status === 401, 'POST /run rejects unauthenticated request with 401');

    // 3. Authorization: Teacher cannot run student compiler endpoint (requireStudent)
    const teacherRes = await fetch(`${baseUrl}/run`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({ compiler: 'python-3.14', code: 'print("hello")' }),
    });
    assert(teacherRes.status === 403, 'POST /run restricts execution to student role with 403');

    // 4. Validation: Missing compiler ID
    const noCompilerRes = await fetch(`${baseUrl}/run`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ code: 'print("hello")' }),
    });
    const noCompilerData = await noCompilerRes.json();
    assert(noCompilerRes.status === 400 && noCompilerData.success === false, 'POST /run rejects missing compiler ID with 400');

    // 5. Validation: Unsupported compiler ID
    const badCompilerRes = await fetch(`${baseUrl}/run`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ compiler: 'invalid-compiler-xyz', code: 'print("hello")' }),
    });
    assert(badCompilerRes.status === 400, 'POST /run rejects unsupported compiler ID with 400');

    // 6. Validation: Empty code
    const emptyCodeRes = await fetch(`${baseUrl}/run`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ compiler: 'python-3.14', code: '   ' }),
    });
    assert(emptyCodeRes.status === 400, 'POST /run rejects empty code with 400');

    // 7. Validation: Code exceeding 100 KB
    const hugeCode = 'a = 1\n'.repeat(25000); // ~150 KB
    const hugeCodeRes = await fetch(`${baseUrl}/run`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ compiler: 'python-3.14', code: hugeCode }),
    });
    assert(hugeCodeRes.status === 400, 'POST /run rejects code exceeding 100 KB limit with 400');

    // 8. Missing API Key handling (when ONLINECOMPILER_API_KEY is unset)
    const originalKey = process.env.ONLINECOMPILER_API_KEY;
    delete process.env.ONLINECOMPILER_API_KEY;

    const noKeyRes = await fetch(`${baseUrl}/run`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ compiler: 'python-3.14', code: 'print("test")' }),
    });
    const noKeyData = await noKeyRes.json();
    assert(noKeyRes.status === 503, 'POST /run safely returns 503 when ONLINECOMPILER_API_KEY is not configured');
    assert(
      noKeyData.message && noKeyData.message.includes('ONLINECOMPILER_API_KEY is not configured'),
      'Clear descriptive error message returned without crashing server'
    );

    // 9. Provider Mock Test: Intercept global.fetch for OnlineCompiler API and test:
    //    a) Python with stdin
    //    b) Java execution
    //    c) Compilation error
    //    d) Provider timeout
    //    e) Verify API key is NOT leaked to response
    const realFetch = global.fetch;
    process.env.ONLINECOMPILER_API_KEY = 'secret_test_onlinecompiler_key_987654';

    let capturedHeaders = null;
    let capturedBody = null;

    // Test 9a: Python with stdin
    global.fetch = async (url, options) => {
      if (url.includes('onlinecompiler.io')) {
        capturedHeaders = options.headers;
        capturedBody = JSON.parse(options.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            output: 'Result: 42\n',
            error: '',
            status: 'success',
            exit_code: 0,
            signal: null,
            truncated: false,
            time: '0.0410',
            total: '0.0520',
            memory: '9120',
          }),
        };
      }
      return realFetch(url, options);
    };

    const pyRunRes = await fetch(`${baseUrl}/run`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({
        compiler: 'python-3.14',
        code: 'num = int(input())\nprint(f"Result: {num * 2}")',
        input: '21',
      }),
    });
    const pyRunData = await pyRunRes.json();

    assert(pyRunRes.status === 200 && pyRunData.success === true, 'Python execution with custom stdin returns 200');
    assert(pyRunData.data.output === 'Result: 42\n', 'Python returns expected stdout output');
    assert(pyRunData.data.exit_code === 0, 'Python execution reports exit_code 0');
    assert(capturedHeaders['Authorization'] === 'secret_test_onlinecompiler_key_987654', 'Authorization header sent with bare API key to OnlineCompiler');
    assert(capturedBody.input === '21', 'Custom stdin input correctly transmitted to provider');

    // Security Check: Verify API key is never exposed in response body or headers
    const stringifiedResponse = JSON.stringify(pyRunData);
    assert(
      !stringifiedResponse.includes('secret_test_onlinecompiler_key_987654'),
      'CRITICAL: API key is NEVER leaked in client response body'
    );
    assert(
      !pyRunRes.headers.get('authorization'),
      'CRITICAL: Provider API key is NEVER exposed in HTTP response headers'
    );

    // Test 9b: Java Execution
    global.fetch = async (url, options) => {
      if (url.includes('onlinecompiler.io')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            output: 'Hello Java 25!\n',
            error: '',
            status: 'success',
            exit_code: 0,
            signal: null,
            truncated: false,
            time: '0.1250',
            total: '0.3500',
            memory: '32500',
          }),
        };
      }
      return realFetch(url, options);
    };

    const javaRunRes = await fetch(`${baseUrl}/run`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({
        compiler: 'openjdk-25',
        code: 'public class Main { public static void main(String[] args) { System.out.println("Hello Java 25!"); } }',
      }),
    });
    const javaRunData = await javaRunRes.json();
    assert(javaRunRes.status === 200 && javaRunData.data.output.includes('Hello Java 25!'), 'Java 25 code runs and returns output');

    // Test 9c: Compilation Error Handling
    global.fetch = async (url, options) => {
      if (url.includes('onlinecompiler.io')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            output: '',
            error: 'Main.java:2: error: \';\' expected\nSystem.out.println("Oops")\n^\n1 error\n',
            status: 'error',
            exit_code: 1,
            signal: null,
            truncated: false,
            time: '0.0800',
            total: '0.1800',
            memory: '28000',
          }),
        };
      }
      return realFetch(url, options);
    };

    const compileErrRes = await fetch(`${baseUrl}/run`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({
        compiler: 'openjdk-25',
        code: 'public class Main { public static void main(String[] args) { System.out.println("Oops") } }',
      }),
    });
    const compileErrData = await compileErrRes.json();
    assert(compileErrRes.status === 200, 'Compilation error returns 200 with error details');
    assert(compileErrData.data.status === 'error' && compileErrData.data.exit_code === 1, 'Error status and exit code 1 preserved');
    assert(compileErrData.data.error.includes('error: \';\' expected'), 'Compilation error message accurately captured');

    // Test 9d: Provider Timeout Simulation
    global.fetch = async (url, options) => {
      if (url.includes('onlinecompiler.io')) {
        const err = new Error('The operation was aborted');
        err.name = 'AbortError';
        throw err;
      }
      return realFetch(url, options);
    };

    const timeoutRes = await fetch(`${baseUrl}/run`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({
        compiler: 'python-3.14',
        code: 'while True: pass',
      }),
    });
    const timeoutData = await timeoutRes.json();
    assert(timeoutRes.status === 504, 'Provider timeout handled safely with HTTP 504');
    assert(timeoutData.message.includes('timed out'), 'Friendly timeout message returned');

    // Restore fetch and key
    global.fetch = realFetch;
    if (originalKey) {
      process.env.ONLINECOMPILER_API_KEY = originalKey;
    } else {
      delete process.env.ONLINECOMPILER_API_KEY;
    }

    // 10. Rate Limiting Test
    // Send requests to hit the limit (limit is 20 per minute per student)
    // We create a fresh student token for rate limit testing
    const rateLimitStudentToken = jwt.sign(
      { id: 'rate_limited_student_9999', role: 'student', email: 'ratelimit@miracleit.com' },
      jwtSecret,
      { expiresIn: '1h' }
    );

    let hitRateLimit = false;
    for (let i = 0; i < 22; i++) {
      const res = await fetch(`${baseUrl}/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rateLimitStudentToken}`,
        },
        body: JSON.stringify({ compiler: 'invalid', code: 'x' }),
      });
      if (res.status === 429) {
        hitRateLimit = true;
        const limitData = await res.json();
        assert(
          limitData.message && limitData.message.includes('Too many code execution requests'),
          'Rate limit triggered at 21st request with 429 and informative message'
        );
        break;
      }
    }
    assert(hitRateLimit, 'Rate limiting successfully restricts excessive requests');

    console.log(`\nCompiler Test Summary: ${passed} passed, ${failed} failed.\n`);
  } catch (err) {
    console.error('Compiler test error:', err);
    failed++;
  } finally {
    server.closeAllConnections?.();
    server.close(() => {
      setImmediate(() => process.exit(failed > 0 ? 1 : 0));
    });
  }
}

runCompilerTests();
