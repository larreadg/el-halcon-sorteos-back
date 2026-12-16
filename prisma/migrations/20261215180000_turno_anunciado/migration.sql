-- AlterTable
ALTER TABLE `turno` ADD COLUMN `anunciado_el` DATETIME(3) NULL;

-- Los ya llamados se anunciaron cuando se llamaron.
UPDATE `turno` SET `anunciado_el` = `atendido_el` WHERE `atendido_el` IS NOT NULL;

-- CreateIndex
CREATE INDEX `turno_fecha_anunciado_el_idx` ON `turno`(`fecha`, `anunciado_el`);
