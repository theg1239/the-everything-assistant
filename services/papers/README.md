# Papers portal

A small Next.js site for adding past exam papers to the archive that the assistant searches.

Drop PDFs or photos, or paste a picture. Photos become one PDF. A model reads the course, exam and year from the first pages, the file goes to Cloudinary and a row goes to the database.

The portal has no sign in. Run it on your own computer, or put it behind something that has one.

## Run

```bash
cd services/papers
npm ci
npm run db:migrate
npm run dev
```

| Setting                                                                | For                                                          |
| ---------------------------------------------------------------------- | ------------------------------------------------------------ |
| `PAPERS_DATABASE_URL`                                                  | The archive. It uses Neon's HTTP driver, so it must be Neon  |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Storing the files                                            |
| `OPENAI_API_KEY`                                                       | Reading the paper                                            |

The app reads the same table with a read only role. If you change `src/db/schema.ts`, check `lib/papers/archive.ts` too.
