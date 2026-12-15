-- CreateTable
CREATE TABLE `cliente` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombres` VARCHAR(100) NOT NULL,
    `apellidos` VARCHAR(100) NOT NULL,
    `documento` VARCHAR(20) NOT NULL,
    `telefono` VARCHAR(20) NULL,
    `ciudad` VARCHAR(100) NULL,
    `creado_el` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `modificado_el` DATETIME(3) NOT NULL,

    UNIQUE INDEX `cliente_documento_key`(`documento`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cupon` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `cliente_id` INTEGER NOT NULL,
    `monto_compra` DECIMAL(15, 0) NOT NULL,
    `cantidad_cupon` INTEGER NOT NULL,
    `creado_el` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `cupon_cliente_id_idx`(`cliente_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `parametro` (
    `clave` VARCHAR(50) NOT NULL,
    `valor` VARCHAR(255) NOT NULL,
    `tipo` ENUM('integer', 'real', 'text') NOT NULL,

    PRIMARY KEY (`clave`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ciudad` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ciudad` VARCHAR(100) NOT NULL,
    `departamento` VARCHAR(100) NOT NULL,

    INDEX `ciudad_ciudad_idx`(`ciudad`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `turno` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `fecha` DATE NOT NULL,
    `numero` INTEGER NOT NULL,
    `creado_el` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `turno_fecha_numero_key`(`fecha`, `numero`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `turno_contador` (
    `fecha` DATE NOT NULL,
    `ultimo` INTEGER NOT NULL,

    PRIMARY KEY (`fecha`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `cupon` ADD CONSTRAINT `cupon_cliente_id_fkey` FOREIGN KEY (`cliente_id`) REFERENCES `cliente`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


-- Agregado a mano: Prisma no expresa CHECK (MySQL los aplica desde 8.0.16).
ALTER TABLE `cupon` ADD CONSTRAINT `cupon_monto_compra_check` CHECK (`monto_compra` > 0);
ALTER TABLE `cupon` ADD CONSTRAINT `cupon_cantidad_cupon_check` CHECK (`cantidad_cupon` > 0);
