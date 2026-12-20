-- Public doctor-profile embeddings for semantic search.
-- Vectors are stored as double precision[] so the MVP does not require the
-- pgvector extension (CI uses plain postgres:15).
CREATE TABLE "doctor_embeddings" (
    "doctor_id" UUID NOT NULL,
    "model" TEXT NOT NULL,
    "dimensions" INTEGER NOT NULL,
    "content_hash" TEXT NOT NULL,
    "embedding" DOUBLE PRECISION[] NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "doctor_embeddings_pkey" PRIMARY KEY ("doctor_id")
);

ALTER TABLE "doctor_embeddings"
    ADD CONSTRAINT "doctor_embeddings_doctor_id_fkey"
    FOREIGN KEY ("doctor_id") REFERENCES "doctors"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
