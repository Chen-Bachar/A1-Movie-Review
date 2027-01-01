import type { RequestHandler } from 'express';
import * as movieService from '../services/movie.service';
import { buildPaginationMeta } from '../utils/pagination';
import { toMovieResponse } from '../utils/serializers';
import type {
  CreateMovieInput,
  ListMoviesQuery,
  UpdateMovieInput,
} from '../validators/movie.validator';

// The routes run `validate` first, and `authenticate` wherever `req.user` is used.

interface MovieIdParams {
  movieId: string;
}

export const listMovies: RequestHandler = async (_req, res) => {
  const { query } = res.locals.validated as { query: ListMoviesQuery };
  const { movies, total } = await movieService.listMovies(query);
  res.json({ data: movies.map(toMovieResponse), meta: buildPaginationMeta(query, total) });
};

export const createMovie: RequestHandler = async (req, res) => {
  const { body } = res.locals.validated as { body: CreateMovieInput };
  const movie = await movieService.createMovie(body, req.user!.id);
  res.status(201).json({ data: toMovieResponse(movie) });
};

export const getMovie: RequestHandler = async (_req, res) => {
  const { params } = res.locals.validated as { params: MovieIdParams };
  const movie = await movieService.getMovie(params.movieId);
  res.json({ data: toMovieResponse(movie) });
};

export const updateMovie: RequestHandler = async (req, res) => {
  const { params, body } = res.locals.validated as {
    params: MovieIdParams;
    body: UpdateMovieInput;
  };
  const movie = await movieService.updateMovie(params.movieId, body, req.user!);
  res.json({ data: toMovieResponse(movie) });
};

export const deleteMovie: RequestHandler = async (req, res) => {
  const { params } = res.locals.validated as { params: MovieIdParams };
  await movieService.deleteMovie(params.movieId, req.user!);
  res.status(204).end();
};
