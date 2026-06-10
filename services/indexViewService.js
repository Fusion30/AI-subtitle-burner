import { reelLibraryService } from './reelLibraryService.js';

export const renderIndexView = async (
  res,
  { result = null, error = null, statusCode = 200 } = {},
) => {
  const yourReels = await reelLibraryService.listReels();

  return res.status(statusCode).render('index', {
    result,
    error,
    yourReels,
  });
};
