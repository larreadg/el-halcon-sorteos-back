-- AlterTable
ALTER TABLE `turno` ADD COLUMN `atendido_el` DATETIME(3) NULL,
    ADD COLUMN `estado` ENUM('pendiente', 'atendido') NOT NULL DEFAULT 'pendiente',
    ADD COLUMN `pc_id` INTEGER NULL;

-- CreateTable
CREATE TABLE `pc` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombre` VARCHAR(50) NOT NULL,
    `activa` BOOLEAN NOT NULL DEFAULT true,
    `creado_el` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `modificado_el` DATETIME(3) NOT NULL,

    UNIQUE INDEX `pc_nombre_key`(`nombre`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `turno_fecha_estado_idx` ON `turno`(`fecha`, `estado`);

-- CreateIndex
CREATE INDEX `turno_pc_id_fecha_idx` ON `turno`(`pc_id`, `fecha`);

-- AddForeignKey
ALTER TABLE `turno` ADD CONSTRAINT `turno_pc_id_fkey` FOREIGN KEY (`pc_id`) REFERENCES `pc`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;



-- Agregado a mano: Prisma no expresa CHECK. Un turno atendido siempre tiene la PC que lo llamó y cuándo.
ALTER TABLE `turno` ADD CONSTRAINT `turno_atendido_check`
    CHECK (`estado` = 'pendiente' OR (`pc_id` IS NOT NULL AND `atendido_el` IS NOT NULL));
