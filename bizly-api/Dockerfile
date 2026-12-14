# API image for hosts that build from a Dockerfile (e.g. Render).
FROM golang:1.27.5-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/bizly-api ./cmd/api

# static binary + CA certificates (TLS to the database); time zones are embedded in the binary
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/bizly-api /bizly-api
ENV APP_ENV=production EMBEDDED_PG=false
USER nonroot
ENTRYPOINT ["/bizly-api"]
