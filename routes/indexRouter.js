import { Router } from 'express';
import { upload } from '../config/multerConfig.js';
import { uploadAndTranscribeAudio } from '../controllers/audioController.js';
import { renderUploadPage } from '../controllers/indexController.js';
import { deleteYourReel } from '../controllers/reelLibraryController.js';

const indexRouter = Router();

indexRouter.get('/', renderUploadPage);
indexRouter.post('/upload-audio', upload.single('audio'), uploadAndTranscribeAudio);
indexRouter.post('/your-reels/:fileName/delete', deleteYourReel);

export default indexRouter;
