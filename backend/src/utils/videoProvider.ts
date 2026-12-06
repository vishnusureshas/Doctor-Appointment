import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from './errors';

export interface VideoMeeting {
  provider: string;
  roomName: string;
  meetingUrl: string;
  expiresAt: Date;
}

export interface VideoParticipant {
  name: string;
  email?: string;
  moderator?: boolean;
}

const roomSafe = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);

export const videoRoomName = (appointmentId: string) =>
  roomSafe(`${env.VIDEO_ROOM_PREFIX}-${appointmentId}`);

export function buildVideoMeeting(input: {
  appointmentId: string;
  startsAt: Date;
}): VideoMeeting {
  if (env.VIDEO_PROVIDER === 'none') {
    throw new AppError(
      503,
      'VIDEO_NOT_CONFIGURED',
      'Video consultation provider is not configured',
    );
  }

  const roomName = videoRoomName(input.appointmentId);
  const base = env.VIDEO_BASE_URL.replace(/\/+$/, '');
  return {
    provider: env.VIDEO_PROVIDER,
    roomName,
    meetingUrl: `${base}/${encodeURIComponent(roomName)}`,
    expiresAt: new Date(
      input.startsAt.getTime() + env.VIDEO_MEETING_TTL_MINUTES * 60 * 1000,
    ),
  };
}

export function createVideoToken(
  meeting: VideoMeeting,
  participant: VideoParticipant,
): string | undefined {
  if (meeting.provider !== 'jitsi') return undefined;
  if (!env.VIDEO_JWT_APP_ID || !env.VIDEO_JWT_SECRET) return undefined;

  return jwt.sign(
    {
      aud: 'jitsi',
      iss: env.VIDEO_JWT_APP_ID,
      sub: env.VIDEO_JWT_SUBDOMAIN,
      room: meeting.roomName,
      exp: Math.floor(meeting.expiresAt.getTime() / 1000),
      context: {
        user: {
          name: participant.name,
          ...(participant.email ? { email: participant.email } : {}),
          moderator: participant.moderator === true,
        },
      },
    },
    env.VIDEO_JWT_SECRET,
    { algorithm: 'HS256', header: { alg: 'HS256', kid: env.VIDEO_JWT_APP_ID } },
  );
}
