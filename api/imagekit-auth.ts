import {
  type ApiRequestLike,
  type ApiResponseLike,
  handleImageKitAuthHttp,
} from './_lib/imagekitAuth.js';

export default async function handler(
  req: ApiRequestLike,
  res: ApiResponseLike,
): Promise<void> {
  await handleImageKitAuthHttp(req, res);
}
