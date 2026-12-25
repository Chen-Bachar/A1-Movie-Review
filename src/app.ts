import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { openApiDocument } from './config/swagger';
import { errorHandler } from './middleware/errorHandler';
import { notFound } from './middleware/notFound';
import { authRouter } from './routes/auth.routes';
import { movieRouter } from './routes/movie.routes';
import { reviewRouter } from './routes/review.routes';

export const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

app.get('/api-docs.json', (_req, res) => {
  res.json(openApiDocument);
});
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));

app.use('/api/v1/auth', authRouter);
app.use('/api/v1/movies', movieRouter);
app.use('/api/v1', reviewRouter);

app.use(notFound);
app.use(errorHandler);
