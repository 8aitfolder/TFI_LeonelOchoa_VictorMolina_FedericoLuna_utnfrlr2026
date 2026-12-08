-- Suma el método de pago al cobro. Los movimientos viejos quedan sin método.
USE atlas;

ALTER TABLE MOVIMIENTO
  ADD COLUMN metodo_pago ENUM(
    'efectivo',
    'transferencia',
    'debito',
    'credito',
    'mercado pago'
  ) NULL
  AFTER monto;
