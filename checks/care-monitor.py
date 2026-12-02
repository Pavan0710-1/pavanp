"""Offline tests for the scheduled probe boundary and its evidence."""
import sys
import unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'monitoring'))
import care

class Monitor(unittest.TestCase):
    host='example.test'
    url='https://example.test/'

    def test_targets(self):
        for u in ['http://example.test','https://127.0.0.1/','https://example.test:8080/','https://user@example.test/','https://other.test/','https://example.test/?q=1']:
            with self.assertRaises(ValueError):care.target(u,{self.host})
        self.assertEqual(care.target(self.url,{self.host}),(self.host,'/'))

    def test_mixed_dns(self):
        with patch('care.socket.getaddrinfo',return_value=[(None,None,None,None,('1.1.1.1',443)),(None,None,None,None,('10.0.0.1',443))]):
            with self.assertRaises(care.OutsideScope):care.public_address(self.host)

    @patch('care.public_address',return_value='1.1.1.1')
    def test_page(self,_):
        responses=[(200,None,'2030-01-01','<a href="/guide">Guide</a><a href="https://other.test/">Other</a>'),(404,None,'2030-01-01','')]
        with patch('care.fetch',side_effect=responses) as request:
            result=care.observe(self.url,{self.host})
            self.assertEqual(result['outcome'],'up')
            self.assertEqual(result['broken'],['/guide'])
            self.assertEqual(result['links'],1)
            self.assertEqual(request.call_args.args[:2],(self.host,'1.1.1.1'))

    @patch('care.public_address',return_value='1.1.1.1')
    def test_redirect_and_access(self,_):
        for status,location,expected in [(302,'https://other.test','unverified'),(403,None,'unverified'),(503,None,'failed')]:
            with patch('care.fetch',return_value=(status,location,None,'')) as request:
                self.assertEqual(care.observe(self.url,{self.host})['outcome'],expected)
                self.assertEqual(request.call_count,1)
        with patch('care.fetch',side_effect=care.ssl.SSLCertVerificationError()):
            self.assertEqual(care.observe(self.url,{self.host})['detail'],'TLS certificate validation failed')

if __name__=='__main__':unittest.main()
