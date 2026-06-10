import { reelLibraryService } from '../services/reelLibraryService.js';
import { renderIndexView } from '../services/indexViewService.js';

export const deleteYourReel = async (req, res) => {
  try {
    await reelLibraryService.deleteReel(req.params.fileName);

    return res.redirect('/');
  } catch (error) {
    return await renderIndexView(res, {
      error: error.message,
      statusCode: 400,
    });
  }
};
