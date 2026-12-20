import { Module } from "@nestjs/common";
import {
  OrganizationsController,
  PlatformOrganizationsController,
} from "./organizations.controller";
import { OrganizationsService } from "./organizations.service";
import { PrismaModule } from "../prisma.module";
import { ModuleCatalogModule } from "../module-catalog/module-catalog.module";
import { YapeQrService } from "./yape-qr.service";

@Module({
  imports: [PrismaModule, ModuleCatalogModule],
  controllers: [OrganizationsController, PlatformOrganizationsController],
  providers: [OrganizationsService, YapeQrService],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
