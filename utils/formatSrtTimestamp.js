export const formatSrtTimestamp = (seconds) => {
  const totalMilliseconds = Math.round(seconds * 1000);
  const milliseconds = totalMilliseconds % 1000;
  const totalSeconds = Math.floor(totalMilliseconds / 1000);
  const formattedSeconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);

  const pad = (value, length = 2) => String(value).padStart(length, '0');

  return `${pad(hours)}:${pad(minutes)}:${pad(formattedSeconds)},${pad(milliseconds, 3)}`;
};

export const formatAssTimestamp = (seconds) => {
  const totalCentiseconds = Math.round(seconds * 100);
  const centiseconds = totalCentiseconds % 100;
  const totalSeconds = Math.floor(totalCentiseconds / 100);
  const formattedSeconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);

  const pad = (value, length = 2) => String(value).padStart(length, '0');

  return `${hours}:${pad(minutes)}:${pad(formattedSeconds)}.${pad(centiseconds)}`;
};
