import { renderIndexView } from '../services/indexViewService.js';

export const renderUploadPage = async (req, res) => {
  return await renderIndexView(res);
};
