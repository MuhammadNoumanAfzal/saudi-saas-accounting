module.exports = {
  apps: [
    {
      name: "kbdaftar-api",
      script: "./artifacts/api-server/dist/index.mjs",
      cwd: "/var/www/kbdaftar",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      max_memory_restart: "900M",
      node_args: "--enable-source-maps",
      env: {
        NODE_ENV: "production",
        PORT: "5000",
      },
    },
  ],
};
