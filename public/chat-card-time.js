const timeZone = 'Asia/Ho_Chi_Minh';
const threadTime = new Intl.DateTimeFormat('vi-VN', {
 hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone
});
const threadDate = new Intl.DateTimeFormat('vi-VN', {
 day: '2-digit', month: '2-digit', year: 'numeric', timeZone
});
const dayMilliseconds = 86_400_000;

function dateParts(timestamp) {
 return Object.fromEntries(threadDate.formatToParts(timestamp).map(({type,value}) => [type,value]));
}

export function formatChatCardTime(timestamp, now = Date.now()) {
 const stamp = new Date(timestamp);
 if (!timestamp || !Number.isFinite(+stamp)) return '';
 const {day,month,year} = dateParts(stamp);
 const today = dateParts(new Date(now));
 // Treat the Vietnam calendar dates as UTC midnights only to count whole days.
 const daysAgo = (Date.UTC(today.year, today.month - 1, today.day) -
  Date.UTC(year, month - 1, day)) / dayMilliseconds;
 if (daysAgo === 0) return threadTime.format(stamp);
 if (daysAgo === 1) return threadTime.format(stamp) + ' Hôm qua';
 return day + '/' + month;
}
