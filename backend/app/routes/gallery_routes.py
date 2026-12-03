from io import BytesIO
import warnings

from flask import Blueprint, jsonify, request, send_file
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy.exc import SQLAlchemyError

from app.extensions import db
from app.models.gallery_photo import GalleryPhoto
from app.routes.admin_routes import admin_required
from flask_jwt_extended import get_jwt_identity


gallery_bp = Blueprint("gallery", __name__)
MAX_FILE_BYTES = 5 * 1024 * 1024
MAX_BODY_BYTES = 2 * MAX_FILE_BYTES + 256 * 1024
MAX_PIXELS = 20_000_000
PAGE_SIZE = 12


def failure(message, status=400):
    return jsonify({"success": False, "message": message}), status


def clean_image(upload):
    if upload is None:
        raise ValueError("Both Before and After photos are required")
    raw = upload.stream.read(MAX_FILE_BYTES + 1)
    if not raw or len(raw) > MAX_FILE_BYTES:
        raise ValueError("Each image must be non-empty and no larger than 5 MB")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(raw)) as source:
                if source.format not in ("JPEG", "PNG", "WEBP") or getattr(source, "is_animated", False):
                    raise ValueError("Use a static JPG, PNG or WebP image")
                if source.width * source.height > MAX_PIXELS:
                    raise ValueError("Image is too large. Maximum 20 megapixels")
                source.load()
                image = ImageOps.exif_transpose(source).convert("RGBA")
                image.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
                flattened = Image.new("RGB", image.size, "white")
                flattened.paste(image, mask=image.getchannel("A"))
                output = BytesIO()
                # Re-encode without EXIF/GPS metadata or original file names.
                flattened.save(output, format="JPEG", quality=85, optimize=True)
                return output.getvalue()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise ValueError("Invalid or unsupported photo") from exc


@gallery_bp.route("/", methods=["GET"])
def list_gallery():
    page = request.args.get("page", default=1, type=int)
    if page < 1 or page > 100000:
        return failure("Invalid page")
    # Only fetch public metadata, never the image blobs or admin account details.
    query = db.session.query(GalleryPhoto.id, GalleryPhoto.title, GalleryPhoto.description, GalleryPhoto.created_at)
    total = query.count()
    rows = query.order_by(GalleryPhoto.id.desc()).offset((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).all()
    response = jsonify({"success": True, "data": [{"id": row.id, "title": row.title, "description": row.description, "created_at": row.created_at.isoformat()} for row in rows], "total": total, "page": page, "page_size": PAGE_SIZE})
    response.headers["Cache-Control"] = "no-store"
    return response


@gallery_bp.route("/<int:photo_id>/<side>", methods=["GET"])
def gallery_image(photo_id, side):
    if side not in ("before", "after"):
        return failure("Photo not found", 404)
    column = GalleryPhoto.before_image if side == "before" else GalleryPhoto.after_image
    row = db.session.query(column).filter(GalleryPhoto.id == photo_id).first()
    if row is None:
        return failure("Photo not found", 404)
    response = send_file(BytesIO(bytes(row[0])), mimetype="image/jpeg", download_name=f"gallery-{photo_id}-{side}.jpg", conditional=False, max_age=0)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@gallery_bp.route("/", methods=["POST"])
@admin_required
def create_gallery_photo():
    if request.content_length is not None and request.content_length > MAX_BODY_BYTES:
        return failure("Upload is too large. Maximum 5 MB per photo", 413)
    # Flask 3.1 supports a per-request body limit; leave other routes unchanged.
    request.max_content_length = MAX_BODY_BYTES
    if request.mimetype != "multipart/form-data":
        return failure("Upload two images using multipart form data", 415)
    title = request.form.get("title", "").strip()
    description = request.form.get("description", "").strip()
    if not title or len(title) > 100 or len(description) > 300:
        return failure("Enter a title of up to 100 characters and description of up to 300 characters")
    if request.form.get("permission_confirmed") != "true":
        return failure("Confirm permission to publish both photos")
    try:
        before = clean_image(request.files.get("before_image"))
        after = clean_image(request.files.get("after_image"))
    except ValueError as exc:
        return failure(str(exc))
    if before == after:
        return failure("Choose different Before and After photos")
    try:
        photo = GalleryPhoto(title=title, description=description or None, before_image=before, after_image=after, created_by_user_id=int(get_jwt_identity()))
        db.session.add(photo)
        db.session.commit()
        return jsonify({"success": True, "message": "Before & After photos published", "id": photo.id}), 201
    except SQLAlchemyError:
        db.session.rollback()
        return failure("Unable to save photos", 500)


@gallery_bp.route("/<int:photo_id>", methods=["DELETE"])
@admin_required
def delete_gallery_photo(photo_id):
    try:
        removed = GalleryPhoto.query.filter_by(id=photo_id).delete(synchronize_session=False)
        if not removed:
            db.session.rollback()
            return failure("Photo not found", 404)
        db.session.commit()
        return jsonify({"success": True, "message": "Before & After photos removed from website"})
    except SQLAlchemyError:
        db.session.rollback()
        return failure("Unable to delete photos", 500)
