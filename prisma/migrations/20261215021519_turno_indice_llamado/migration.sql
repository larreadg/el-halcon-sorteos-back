-- DropIndex
DROP INDEX `turno_fecha_estado_idx` ON `turno`;

-- CreateIndex
CREATE INDEX `turno_fecha_estado_numero_idx` ON `turno`(`fecha`, `estado`, `numero`);
