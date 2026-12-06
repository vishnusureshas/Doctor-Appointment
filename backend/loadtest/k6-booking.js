import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

const base = __ENV.BASE_URL;
if (!base) throw new Error('BASE_URL is required, e.g. https://api.example.com');

const loginFailures = new Rate('login_failures');

export const options = {
  scenarios: {
    browse: {
      executor: 'constant-vus',
      vus: Number(__ENV.VUS || 20),
      duration: __ENV.DURATION || '2m',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<1500'],
    login_failures: ['rate<0.05'],
  },
};

export default function () {
  const health = http.get(`${base}/health/ready`);
  check(health, { 'health ready': (r) => r.status === 200 });

  const clinics = http.get(`${base}/api/v1/clinics`);
  check(clinics, {
    'clinics 200': (r) => r.status === 200 && r.json('success') === true,
  });

  if (__ENV.EMAIL && __ENV.PASSWORD) {
    const login = http.post(
      `${base}/api/v1/auth/login`,
      JSON.stringify({ email: __ENV.EMAIL, password: __ENV.PASSWORD }),
      { headers: { 'Content-Type': 'application/json' } },
    );
    const ok = check(login, { 'login 200': (r) => r.status === 200 });
    loginFailures.add(!ok);
  }

  sleep(1);
}
