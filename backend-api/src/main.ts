import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import cookieParser = require("cookie-parser");
import { AppModule } from "./app.module";
import { HttpExceptionFilter } from "./common/filters/http-exception.filter";
import { RequestIdMiddleware } from "./common/middleware/request-id.middleware";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.use(cookieParser());
  const requestIdMiddleware = new RequestIdMiddleware();
  app.use(requestIdMiddleware.use.bind(requestIdMiddleware));
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  app.useGlobalFilters(new HttpExceptionFilter());
  app.enableCors({
    origin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
    credentials: true,
  });

  // Not exposed in production: this is an internal reference for whoever is
  // building the admin-web/Flutter clients against this API, not a public
  // surface. Every existing controller/DTO is picked up automatically by
  // Nest's reflection even without manual @ApiProperty() annotations; those
  // can be added incrementally where the auto-generated doc isn't clear.
  if (process.env.NODE_ENV !== "production") {
    const config = new DocumentBuilder()
      .setTitle("Cyrene Residence API")
      .setDescription("Admin web + Owner/Worker/Security mobile backend")
      .setVersion("4.0.0")
      .addBearerAuth()
      .addCookieAuth("cyrene_session")
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup("api/docs", app, document);
  }

  const port = process.env.PORT ?? 4000;
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`Cyrene backend API listening on :${port}`);
  if (process.env.NODE_ENV !== "production") {
    // eslint-disable-next-line no-console
    console.log(`API docs: http://localhost:${port}/api/docs`);
  }
}

bootstrap();
