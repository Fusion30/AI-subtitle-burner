export const toPublicUrl = (filePath) => {
  const normalizedPath = filePath.replace(/\\/g, '/');
  const encodedPath = normalizedPath.split('/').map(encodeURIComponent).join('/');

  return `/${encodedPath}`;
};
