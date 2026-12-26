// In a browser anybody could read the API key.
export const refuse = (): never => {
  throw new Error(
    "cloud-asset-s3 sólo funciona en Node.js. En una página, cualquiera podría leer la API key: usalo en tu backend",
  );
};
