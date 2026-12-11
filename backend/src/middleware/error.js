module.exports = (err, req, res, next) => {
  const status = err.statusCode || err.status || (err.name === 'ValidationError' ? 400 : 500);
  if (process.env.NODE_ENV !== 'production') console.error(err);
  res.status(status).json({ success: false, message: status >= 500 ? 'Internal server error' : err.message });
};
