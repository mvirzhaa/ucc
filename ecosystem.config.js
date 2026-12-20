module.exports = {
  apps: [
    {
      name: 'ucc-uika',
      script: 'src/server.js',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PORT: 3008,
        BASE_PATH: '/ucc-uika',
        BASE_URL: 'https://s.uika-bogor.ac.id/ucc-uika',
      },
    },
  ],
};
