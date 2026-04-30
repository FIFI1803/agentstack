// Vercel serverless function — replaces the local filesystem read
// Stacks are managed on your Proxmox server, not in the cloud.
// This endpoint returns the empty state so the dashboard renders cleanly.

export default function handler(req, res) {
  res.status(200).json({ stacks: [] });
}
