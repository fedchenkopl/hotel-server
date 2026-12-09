function toMinutes(value) {
    const match = /^(\d{2}):(\d{2})$/.exec(value || '');
    if (!match) return null;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return null;
    return hours * 60 + minutes;
}

function hasTimeOverlap(requestedStart, requestedDuration, existingBookings) {
    const start = toMinutes(requestedStart);
    if (start === null || !Number.isFinite(requestedDuration) || requestedDuration < 1) return true;
    const end = start + requestedDuration;
    return existingBookings.some((booking) => {
        const otherStart = toMinutes(booking.servingTime);
        if (otherStart === null) return false;
        const otherEnd = otherStart + Math.max(1, Number(booking.duration) || 60);
        return start < otherEnd && otherStart < end;
    });
}

function isValidReview(rating, comment) {
    return Number.isInteger(Number(rating)) && Number(rating) >= 1 && Number(rating) <= 5 &&
        typeof comment === 'string' && comment.trim().length >= 3 && comment.trim().length <= 1500;
}

module.exports = { toMinutes, hasTimeOverlap, isValidReview };
