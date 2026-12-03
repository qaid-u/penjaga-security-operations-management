const express = require('express');
const multer = require('multer');
const guides = require('../controllers/panduanController');
const { auth, requireRole, roles } = require('../middleware/auth');

const router = express.Router();
const admin = [auth, requireRole(roles.admin)];
// Kept in memory so nothing reaches disk before its content is verified.
const imageUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 0 } });

router.get('/', auth, guides.getGuides);
router.get('/maklum-balas', ...admin, guides.getFeedbackSummary);
router.post('/', ...admin, guides.createGuide);
router.post('/imej', ...admin, imageUpload.single('imej'), guides.uploadImage);
router.put('/:id', ...admin, guides.updateGuide);
router.delete('/:id', ...admin, guides.deleteGuide);
router.get('/:slug/imej/:fail', auth, guides.getImage);
router.post('/:slug/maklum-balas', auth, guides.saveFeedback);

module.exports = router;
