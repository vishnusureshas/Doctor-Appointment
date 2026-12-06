import multer from 'multer';
import { AppError } from '../utils/errors';

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'application/pdf'];

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.includes(file.mimetype)) {
      return cb(new AppError(422, 'UNSUPPORTED_FILE_TYPE', 'Unsupported file type'));
    }
    cb(null, true);
  },
});
