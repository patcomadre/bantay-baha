import { Router } from 'express';
import * as barangays from '../controllers/barangayController.js';
import { requireRole } from '../middleware/auth.js';

const router = Router();
router.get('/', barangays.list);
router.get('/:id', barangays.getOne);
router.post('/', requireRole('mdrrmo'), barangays.create);
router.put('/:id', requireRole('mdrrmo'), barangays.update);
router.delete('/:id', requireRole('mdrrmo'), barangays.remove);
export default router;
