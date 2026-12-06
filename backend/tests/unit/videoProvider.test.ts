import { describe, it, expect, afterEach } from 'vitest';
import jwt from 'jsonwebtoken';
import { env } from '../../src/config/env';
import { buildVideoMeeting, createVideoToken, videoRoomName } from '../../src/utils/videoProvider';

const original = {
  appId: env.VIDEO_JWT_APP_ID,
  secret: env.VIDEO_JWT_SECRET,
};

afterEach(() => {
  env.VIDEO_JWT_APP_ID = original.appId;
  env.VIDEO_JWT_SECRET = original.secret;
});

describe('video provider', () => {
  it('builds a deterministic, URL-safe Jitsi room', () => {
    const meeting = buildVideoMeeting({
      appointmentId: 'abc-123/../x',
      startsAt: new Date(Date.now() + 60 * 60 * 1000),
    });

    expect(meeting.provider).toBe('jitsi');
    expect(meeting.roomName).toBe(videoRoomName('abc-123/../x'));
    expect(meeting.roomName).toMatch(/^doctor-appt-[a-zA-Z0-9_-]+$/);
    expect(meeting.meetingUrl).toBe(`https://meet.jit.si/${meeting.roomName}`);
  });

  it('omits a JWT when the deployment has no Jitsi credentials', () => {
    env.VIDEO_JWT_APP_ID = '';
    env.VIDEO_JWT_SECRET = '';
    const meeting = buildVideoMeeting({
      appointmentId: 'appt-1',
      startsAt: new Date(Date.now() + 60 * 60 * 1000),
    });

    expect(createVideoToken(meeting, { name: 'Patient' })).toBeUndefined();
  });

  it('signs a scoped Jitsi JWT when credentials are configured', () => {
    env.VIDEO_JWT_APP_ID = 'test_app';
    env.VIDEO_JWT_SECRET = 'test_secret_at_least_16_chars';
    const meeting = buildVideoMeeting({
      appointmentId: 'appt-2',
      startsAt: new Date(Date.now() + 60 * 60 * 1000),
    });

    const token = createVideoToken(meeting, {
      name: 'Dr Test',
      email: 'dr@test.dev',
      moderator: true,
    });
    expect(token).toBeTruthy();

    const decoded = jwt.verify(token!, env.VIDEO_JWT_SECRET) as jwt.JwtPayload;
    expect(decoded.aud).toBe('jitsi');
    expect(decoded.iss).toBe('test_app');
    expect(decoded.room).toBe(meeting.roomName);
    expect((decoded.context as { user: { moderator: boolean } }).user.moderator).toBe(true);
  });
});
