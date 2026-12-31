import { Router } from "express";
import { authenticate } from "../middlewares/authenticate.js";
import { authorize } from "../middlewares/authorize.js";
import { idParams, validate, validateParams } from "../middlewares/validation.js";
import { updateRoleSchema } from "./admin.validation.js";
import * as controller from "./adminController.js";

const adminRouter = Router();

// Every route below runs authenticate (who are you) THEN authorize("ADMIN")
// (are you allowed here). authenticate alone only proves identity — it says
// nothing about permission, which is why RBAC needs its own gate on top of it.
adminRouter.use(authenticate(), authorize("ADMIN"));

const hasId = validateParams(idParams);
adminRouter.get("/files", controller.listAllFiles);
adminRouter.delete("/files/:id", hasId, controller.adminDeleteFile);
adminRouter.get("/users", controller.listAllUsers);
adminRouter.patch("/users/:id/role", hasId, validate(updateRoleSchema), controller.updateUserRole);
adminRouter.get("/audit-logs", controller.queryAuditLogs);

export default adminRouter;
