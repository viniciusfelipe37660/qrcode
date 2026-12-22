export const TEST_DATABASE = {
  user: "postgres",
  password: "postgres",
  port: 54329,
  name: "qrcode_test",
};

export const TEST_DATABASE_URL = `postgresql://${TEST_DATABASE.user}:${TEST_DATABASE.password}@localhost:${TEST_DATABASE.port}/${TEST_DATABASE.name}`;
