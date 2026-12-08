import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PlanEnforcementService } from '../../common/plan/plan-enforcement.service';
import type { JwtPayload } from '../../common/types/jwt-payload.interface';
import { CreateGrupoDto } from './dto/create-grupo.dto';
import { FilterGruposDto } from './dto/filter-grupos.dto';
import { AddGrupoMembroDto, UpdateGrupoMembroDto } from './dto/manage-grupo-membro.dto';
import { SaveGrupoEncontroDto } from './dto/save-grupo-encontro.dto';
import { UpdateGrupoDto, UpdateGrupoStatusDto } from './dto/update-grupo.dto';
import { GruposService } from './grupos.service';

@ApiTags('grupos')
@ApiBearerAuth()
@Controller('grupos')
export class GruposController {
  constructor(
    private readonly gruposService: GruposService,
    private readonly planEnforcement: PlanEnforcementService,
  ) {}

  private async ensurePlanAccess(user: JwtPayload) {
    await this.planEnforcement.assertFeatureEnabled(user.tenantId!, 'gruposCrescimento');
  }

  @Get()
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async findAll(@CurrentUser() user: JwtPayload, @Query() filters: FilterGruposDto) {
    await this.ensurePlanAccess(user);
    return this.gruposService.findAll(user.tenantId!, filters, user);
  }

  @Get('resumo-saude')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async getHealthSummary(@CurrentUser() user: JwtPayload) {
    await this.ensurePlanAccess(user);
    return this.gruposService.getHealthSummary(user.tenantId!, user);
  }

  @Get('membros-sem-grupo')
  @Roles(Role.ADMIN, Role.STAFF)
  async listMembrosSemGrupo(@CurrentUser() user: JwtPayload) {
    await this.ensurePlanAccess(user);
    return this.gruposService.listMembrosSemGrupo(user.tenantId!);
  }

  @Get('meus')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async findMyGroups(@CurrentUser() user: JwtPayload) {
    await this.ensurePlanAccess(user);
    return this.gruposService.findMyGroups(user.tenantId!, user);
  }

  @Get('visualizacao')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async findAllVisualizacao(@CurrentUser() user: JwtPayload) {
    await this.ensurePlanAccess(user);
    return this.gruposService.findAllVisualizacao(user.tenantId!, user);
  }

  @Get(':id/membros-disponiveis')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async listMembrosDisponiveis(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
  ) {
    await this.ensurePlanAccess(user);
    return this.gruposService.listMembrosDisponiveis(user.tenantId!, id, user);
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async findOne(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    await this.ensurePlanAccess(user);
    return this.gruposService.findOne(user.tenantId!, id, user);
  }

  @Post()
  @Roles(Role.ADMIN, Role.STAFF)
  async create(@CurrentUser() user: JwtPayload, @Body() dto: CreateGrupoDto) {
    await this.ensurePlanAccess(user);
    return this.gruposService.create(user.tenantId!, dto);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.STAFF)
  async update(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateGrupoDto,
  ) {
    await this.ensurePlanAccess(user);
    return this.gruposService.update(user.tenantId!, id, dto);
  }

  @Patch(':id/status')
  @Roles(Role.ADMIN, Role.STAFF)
  async updateStatus(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateGrupoStatusDto,
  ) {
    await this.ensurePlanAccess(user);
    return this.gruposService.updateStatus(user.tenantId!, id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.STAFF)
  async remove(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    await this.ensurePlanAccess(user);
    return this.gruposService.remove(user.tenantId!, id);
  }

  @Post(':id/membros')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async addMembro(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: AddGrupoMembroDto,
  ) {
    await this.ensurePlanAccess(user);
    return this.gruposService.addOrReactivateMembro(user.tenantId!, id, dto, user);
  }

  @Patch(':id/membros/:membroId')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async updateMembro(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('membroId') membroId: string,
    @Body() dto: UpdateGrupoMembroDto,
  ) {
    await this.ensurePlanAccess(user);
    return this.gruposService.updateMembro(user.tenantId!, id, membroId, dto, user);
  }

  @Delete(':id/membros/:membroId')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async removeMembro(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('membroId') membroId: string,
  ) {
    await this.ensurePlanAccess(user);
    return this.gruposService.removeMembro(user.tenantId!, id, membroId, user);
  }

  @Get(':id/encontros')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async listEncontros(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    await this.ensurePlanAccess(user);
    return this.gruposService.listEncontros(user.tenantId!, id, user);
  }

  @Post(':id/encontros')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async saveEncontro(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: SaveGrupoEncontroDto,
  ) {
    await this.ensurePlanAccess(user);
    return this.gruposService.saveEncontro(user.tenantId!, id, dto, user);
  }

  @Patch(':id/encontros/:encontroId')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async updateEncontro(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('encontroId') encontroId: string,
    @Body() dto: SaveGrupoEncontroDto,
  ) {
    await this.ensurePlanAccess(user);
    return this.gruposService.updateEncontro(user.tenantId!, id, encontroId, dto, user);
  }
}
