import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { fileController } from '../controllers/file.controller';

export const fileRoutes = Router();

// Ownership-checked signed URL (auth required).
fileRoutes.get('/:fileKey/signed-url', authenticate, fileController.signedUrl);
// Download via short-lived HMAC signature (no session needed; sig proves access).
fileRoutes.get('/:fileKey', fileController.download);
