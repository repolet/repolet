# Security

Never commit .env files, GitHub App private keys or webhook secrets. Use HTTPS ingress, least-privilege App permissions, database backups and a secret manager in production. Plugins run in-process with the App's privileges; load trusted code only. See the OctoForge security documentation.
