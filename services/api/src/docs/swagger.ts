import { Router } from "express";
import swaggerUi from "swagger-ui-express";
import helmet from "helmet";

import { openApiSpecification } from "./openapi";

const router = Router();

router.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
        upgradeInsecureRequests: null
      }
    }
  })
);

router.get("/openapi.json", (_req, res) => {
  res.json(openApiSpecification);
});

router.use(
  "/",
  swaggerUi.serve,
  swaggerUi.setup(openApiSpecification, {
    explorer: true,

    customSiteTitle: "WorkSphere API Documentation",

    swaggerOptions: {
      persistAuthorization: false,
      displayRequestDuration: true,
      docExpansion: "none",
      filter: true,
      validatorUrl: null
    }
  })
);

export default router;