import pino from "pino";

const isProduction = process.env.NODE_ENV === "production";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  serializers:{
    err(error){return {type:error?.name||'Error',code:/^[A-Z0-9_]{1,40}$/.test(String(error?.code||''))?error.code:undefined};},
  },
  redact: [
    "req.headers.authorization",
    "req.headers.cookie",
    "res.headers['set-cookie']",
    "password","secret","token","privateKey","privateKeyPem","binarySecurityToken",
    "*.password","*.secret","*.token","*.privateKey","*.privateKeyPem","*.binarySecurityToken",
  ],
  ...(isProduction
    ? {}
    : {
        transport: {
          target: "pino-pretty",
          options: { colorize: true },
        },
      }),
});
