import { Router } from 'express';
import * as reports from '../controllers/reportController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);
router.get('/', reports.list);
router.get('/:id', reports.getOne);
router.post('/', reports.create);
router.put('/:id', reports.update);
router.delete('/:id', reports.remove);
export default router;
