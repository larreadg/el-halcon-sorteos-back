-- CreateEnum
CREATE TYPE "parametro_tipo" AS ENUM ('integer', 'real', 'text');

-- CreateTable
CREATE TABLE "cliente" (
    "id" SERIAL NOT NULL,
    "nombres" VARCHAR(100) NOT NULL,
    "apellidos" VARCHAR(100) NOT NULL,
    "documento" VARCHAR(20) NOT NULL,
    "telefono" VARCHAR(20),
    "ciudad" VARCHAR(100),
    "creado_el" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modificado_el" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cupon" (
    "id" SERIAL NOT NULL,
    "cliente_id" INTEGER NOT NULL,
    "monto_compra" DECIMAL(15,0) NOT NULL,
    "cantidad_cupon" INTEGER NOT NULL,
    "creado_el" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cupon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parametro" (
    "clave" VARCHAR(50) NOT NULL,
    "valor" TEXT NOT NULL,
    "tipo" "parametro_tipo" NOT NULL,

    CONSTRAINT "parametro_pkey" PRIMARY KEY ("clave")
);

-- CreateTable
CREATE TABLE "ciudad" (
    "id" SERIAL NOT NULL,
    "ciudad" VARCHAR(100) NOT NULL,
    "departamento" VARCHAR(100) NOT NULL,

    CONSTRAINT "ciudad_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cliente_documento_key" ON "cliente"("documento");

-- CreateIndex
CREATE INDEX "cupon_cliente_id_idx" ON "cupon"("cliente_id");

-- CreateIndex
CREATE INDEX "ciudad_ciudad_idx" ON "ciudad"("ciudad");

-- AddForeignKey
ALTER TABLE "cupon" ADD CONSTRAINT "cupon_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Agregado a mano: Prisma no expresa CHECK.
ALTER TABLE "cupon" ADD CONSTRAINT "cupon_monto_compra_check" CHECK ("monto_compra" > 0);
ALTER TABLE "cupon" ADD CONSTRAINT "cupon_cantidad_cupon_check" CHECK ("cantidad_cupon" > 0);
