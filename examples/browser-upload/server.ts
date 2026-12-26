import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { json } from "node:stream/consumers";
import { type CloudAssetS3, ValidationError } from "cloud-asset-s3";

const page = new URL("page.html", import.meta.url);
const maxBytes = 10 * 1024 * 1024;

// The backend of an application whose users upload their own photos. The photo goes from the page to the
// platform: here only comes what it is. The project has to allow it, with browserUploadEnabled and the
// address of this page in browserUploadOrigins.
export const createPhotoServer = (cloud: CloudAssetS3) =>
  createServer(async (request, response) => {
    const answer = (status: number, data: object) =>
      response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(data));

    if (request.method === "GET") {
      response.setHeader("Content-Type", "text/html; charset=utf-8").end(await readFile(page));
      return;
    }
    try {
      // Before this, look at who is asking: each permission is an asset of yours.
      const { name, type, size } = (await json(request)) as {
        name: string;
        type: "image/jpeg";
        size: number;
      };
      if (size > maxBytes) return answer(413, { message: "La foto pesa más de 10 MB" });

      // This is all that the page gets, and the API key is not in it.
      const grant = await cloud.uploads.createGrant({
        originalName: name,
        contentType: type,
        bytes: size,
        folder: "clientes",
        createFolder: true,
      });
      return answer(201, grant);
    } catch (error) {
      if (error instanceof ValidationError) return answer(400, { message: error.message });
      // The address of the upload is never in an error of this package.
      console.error(error);
      return answer(502, { message: "Ahora no se pueden subir fotos: probá en un rato" });
    }
  });
