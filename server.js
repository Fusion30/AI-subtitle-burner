import 'dotenv/config';
import express from 'express';
import indexRouter from './routes/indexRouter.js';

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.use('/outputs', express.static('outputs'));
app.use(express.urlencoded({ extended: false }));
app.use('/', indexRouter);

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
