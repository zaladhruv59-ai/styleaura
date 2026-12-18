import {
  type ApiRequestLike,
  type ApiResponseLike,
  handleImageKitDeleteHttp,
} from './_lib/imagekitAuth';

export default async function handler(
  req: ApiRequestLike,
  res: ApiResponseLike,
): Promise<void> {
  await handleImageKitDeleteHttp(req, res);
}
