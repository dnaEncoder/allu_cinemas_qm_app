import type { Movie } from "@/types";

/**
 * Now showing. Posters are typographic (see PosterArt): two palette colours
 * plus a motif. No real poster art is used.
 */
export const MOVIES: Movie[] = [
  {
    id: "kalki-2898-ad",
    title: "Kalki 2898 AD",
    language: "Telugu",
    runtimeMin: 177,
    certificate: "UA",
    rating: 8.1,
    genres: ["Sci-fi", "Action", "Mythology"],
    synopsis:
      "In the last city on a ruined Earth, a bounty hunter chasing one big payday crosses paths with a woman carrying a child the old stories foretold, and an ancient warrior sworn to protect it.",
    showtimes: ["12:15 PM", "4:00 PM", "7:30 PM", "10:45 PM"],
    poster: { bg: "navy-950", fg: "gold-300", motif: "orbit", titleLines: ["KALKI", "2898 AD"] },
  },
  {
    id: "devara-part-1",
    title: "Devara Part 1",
    language: "Telugu",
    runtimeMin: 168,
    certificate: "UA",
    rating: 7.4,
    genres: ["Action", "Drama"],
    synopsis:
      "On a coastline that lives in fear of the sea, a fearless man's legend outgrows him, and the son who inherits it must decide what kind of man to be.",
    showtimes: ["1:30 PM", "5:00 PM", "8:15 PM"],
    poster: { bg: "navy-800", fg: "ivory-50", motif: "waves", titleLines: ["DEVARA", "Part 1"] },
  },
  {
    id: "the-garfield-movie",
    title: "The Garfield Movie",
    language: "English",
    runtimeMin: 101,
    certificate: "U",
    rating: 6.6,
    genres: ["Animation", "Comedy", "Family"],
    synopsis:
      "A lasagna-loving indoor cat is dragged into a very outdoor heist when his long-lost father turns up with a plan and a debt to settle.",
    showtimes: ["11:00 AM", "2:45 PM", "6:45 PM"],
    poster: { bg: "gold-500", fg: "navy-950", motif: "stripes", titleLines: ["The", "Garfield", "Movie"] },
  },
  {
    id: "inside-out-2",
    title: "Inside Out 2",
    language: "English",
    runtimeMin: 96,
    certificate: "U",
    rating: 8.0,
    genres: ["Animation", "Family"],
    synopsis:
      "Riley turns thirteen and a crew of brand-new emotions moves into Headquarters overnight. Nobody is quite sure who is in charge any more.",
    showtimes: ["10:30 AM", "1:15 PM", "7:00 PM"],
    poster: { bg: "ivory-100", fg: "navy-900", motif: "orbs", titleLines: ["Inside", "Out 2"] },
  },
];

const BY_ID = new Map(MOVIES.map((m) => [m.id, m]));

export function getMovie(id: string): Movie | undefined {
  return BY_ID.get(id);
}
