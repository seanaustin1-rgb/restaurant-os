# Bottle360 working source

Studio.html is the current working source, copied from v0.12.11.
The live encrypted pilot is v0.12.10. Do not mistake local source for the deployed app.
Historical b*source, b*live and b*publish folders are retained as archives.

The workflow directory holds the existing local photo processing pipeline.
Run it in a separate batch work directory containing the source ZIPs, the u2netp.onnx model and installed dependencies.
Its publish stage needs the restaurant-os checkout as an argument, with its node_modules installed.
This workflow is still local. It is not an integrated hosted background removal service.
checked.json holds the reviewed original hashes. New originals require label review.
Review outputs before importing. Never run import-approved.cjs as part of the routine pipeline.

Release checks
- Verify camera, retakes and persistence on iPhone.
- Verify two 20-photo batches and reset after download.
- Verify transfer to authenticated Vault staff uploader.
- Verify catalog photo status after upload.
- Keep originals and review glass edges.

The repository copy in tools/bottle360 is authoritative for future edits. Download u2netp.onnx from https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx into workflow before running. Preserve its license and source when distributing the model.
