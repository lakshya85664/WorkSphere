import {
  Registry,
  collectDefaultMetrics,
  Counter,
  Histogram,
} from "prom-client";

export const metricsRegistry = new Registry();

metricsRegistry.setDefaultLabels({
  service: "worksphere-api",
});

collectDefaultMetrics({
  register: metricsRegistry,
});

export const httpRequestsTotal = new Counter({
  name: "worksphere_http_requests_total",
  help: "Total HTTP requests",
  labelNames: ["method", "status"] as const,
  registers: [metricsRegistry],
});

export const httpRequestDuration = new Histogram({
  name: "worksphere_http_request_duration_seconds",
  help: "HTTP request duration in seconds",
  labelNames: ["method", "status"] as const,
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10],
  registers: [metricsRegistry],
});

export const toolExecutionsTotal = new Counter({
  name: "worksphere_tool_executions_total",
  help: "Total integration tool execution attempts",
  labelNames: ["outcome"] as const,
  registers: [metricsRegistry],
});

export const toolExecutionDuration = new Histogram({
  name: "worksphere_tool_execution_duration_seconds",
  help: "Integration tool execution duration",
  labelNames: ["outcome"] as const,
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10],
  registers: [metricsRegistry],
});

export const webhookDeliveriesTotal = new Counter({
  name: "worksphere_webhook_deliveries_total",
  help: "Webhook delivery outcomes",
  labelNames: ["outcome"] as const,
  registers: [metricsRegistry],
});