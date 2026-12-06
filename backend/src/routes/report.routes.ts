import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { adminReportController } from '../controllers/admin.controller';

// Top-level reports (§33 / §49): same handlers as /admin/reports, gated by
// the reports.* permissions. The detailed endpoints stay under /admin.
export const reportRoutes = Router();

reportRoutes.use(authenticate);
reportRoutes.get('/', requirePermission('reports.read'), adminReportController.summary);
reportRoutes.post('/export', requirePermission('reports.export'), adminReportController.export);